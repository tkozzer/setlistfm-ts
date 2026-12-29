/**
 * @file offlineGuard.ts
 * @description Global Vitest setup guard that fails closed whenever test code
 * attempts an outbound `fetch` to any non-loopback host (including `api.setlist.fm`).
 * Ensures CI and local test runs stay strictly offline with zero real API calls.
 * @author tkozzer
 * @module tests/setup/offlineGuard
 */

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/**
 * Error thrown when an automated test attempts a non-loopback network call.
 */
export class OfflineNetworkGuardError extends Error {
  readonly targetUrl: string;

  constructor(targetUrl: string) {
    super(
      `Offline test guard blocked outbound network request to "${targetUrl}". Automated tests must use loopback (127.0.0.1) or mock fetch transport.`,
    );
    this.name = "OfflineNetworkGuardError";
    this.targetUrl = targetUrl;
  }
}

/**
 * Returns `true` only for explicit local loopback HTTP(S) URLs.
 */
export function isLoopbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function extractRequestUrl(input: string | URL | Request): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

const GUARD_MARKER = "__setlistfmOfflineGuardInstalled";

const nativeFetch = globalThis.fetch;
if (
  typeof nativeFetch === "function" &&
  !(nativeFetch as unknown as Record<string, unknown>)[GUARD_MARKER]
) {
  const guardedFetch: typeof globalThis.fetch = (input, init) => {
    const targetUrl = extractRequestUrl(input);
    if (!isLoopbackUrl(targetUrl)) {
      return Promise.reject(new OfflineNetworkGuardError(targetUrl));
    }
    return nativeFetch(input, init);
  };
  (guardedFetch as unknown as Record<string, unknown>)[GUARD_MARKER] = true;
  globalThis.fetch = guardedFetch;
}
