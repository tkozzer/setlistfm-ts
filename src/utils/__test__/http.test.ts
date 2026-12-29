/**
 * @file http.test.ts
 * @description Unit tests for the zero-dependency native Fetch HTTP client.
 * @author tkozzer
 * @module utils/http
 */

import {
  AuthenticationError,
  NotFoundError,
  RateLimitError,
  ServerError,
  SetlistFMAPIError,
  SetlistFMError,
  TimeoutError,
  ValidationError,
} from "@shared/error";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { API_BASE_URL, DEFAULT_TIMEOUT, HttpClient } from "../http";
import { RateLimitProfile } from "../rateLimiter";

function createJsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(body === undefined ? "" : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
  });
}

describe("HTTP Client (native fetch)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Constants & Configuration", () => {
    it("should export expected constants", () => {
      expect(API_BASE_URL).toBe("https://api.setlist.fm/rest/1.0");
      expect(DEFAULT_TIMEOUT).toBe(10000);
    });

    it("should validate required configuration fields", () => {
      expect(
        () =>
          new HttpClient({
            apiKey: "   ",
            userAgent: "test-app",
            rateLimit: { profile: RateLimitProfile.DISABLED },
          }),
      ).toThrow(ValidationError);

      expect(
        () =>
          new HttpClient({
            apiKey: "key",
            userAgent: "",
            rateLimit: { profile: RateLimitProfile.DISABLED },
          }),
      ).toThrow(ValidationError);

      expect(
        () =>
          new HttpClient({
            apiKey: "key",
            userAgent: "app",
            timeout: -1,
            rateLimit: { profile: RateLimitProfile.DISABLED },
          }),
      ).toThrow(ValidationError);

      expect(
        () =>
          new HttpClient({
            apiKey: "key",
            userAgent: "app",
            language: "INVALID",
            rateLimit: { profile: RateLimitProfile.DISABLED },
          }),
      ).toThrow(ValidationError);

      expect(
        () =>
          new HttpClient({
            apiKey: "key",
            userAgent: "app",
            baseUrl: "not-a-url",
            rateLimit: { profile: RateLimitProfile.DISABLED },
          }),
      ).toThrow(ValidationError);

      expect(
        () =>
          new HttpClient({
            apiKey: "key",
            userAgent: "app",
            baseUrl: "ftp://api.setlist.fm/rest/1.0",
            rateLimit: { profile: RateLimitProfile.DISABLED },
          }),
      ).toThrow(ValidationError);
    });

    it("should normalize baseUrl, support timeout: 0, language updates, and rate limiter access", () => {
      const mockFetch = vi.fn<typeof fetch>();
      const client = new HttpClient({
        apiKey: "  test-key  ",
        userAgent: "  test-app  ",
        baseUrl: "https://api.setlist.fm/rest/1.0///",
        timeout: 0,
        language: "es",
        rateLimit: { profile: RateLimitProfile.STANDARD },
        fetch: mockFetch,
      });

      expect(client.getBaseUrl()).toBe("https://api.setlist.fm/rest/1.0");
      expect(client.getLanguage()).toBe("es");
      client.setLanguage("fr");
      expect(client.getLanguage()).toBe("fr");
      expect(() => client.setLanguage("FR")).toThrow(ValidationError);
      expect(client.getRateLimiter()).toBeDefined();
      expect(client.getRateLimitStatus().profile).toBe(RateLimitProfile.STANDARD);
    });

    it("should throw SetlistFMError if fetch is unavailable", () => {
      const originalFetch = globalThis.fetch;
      vi.stubGlobal("fetch", undefined);
      try {
        expect(
          () =>
            new HttpClient({
              apiKey: "key",
              userAgent: "app",
              rateLimit: { profile: RateLimitProfile.DISABLED },
            }),
        ).toThrow(SetlistFMError);
      } finally {
        vi.stubGlobal("fetch", originalFetch);
      }
    });
  });

  describe("Requests, Headers & Query Parameters", () => {
    it("should build URL, serialize query params, and send required headers", async () => {
      const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(createJsonResponse({ ok: true }));
      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app/1.0",
        language: "en",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      const result = await client.get<{ ok: boolean }>("search/artists", {
        artistName: "The Beatles",
        p: 2,
        sort: undefined,
      });

      expect(result).toEqual({ ok: true });
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0];
      expect(url).toBe("https://api.setlist.fm/rest/1.0/search/artists?artistName=The+Beatles&p=2");
      expect(init?.method).toBe("GET");
      expect(init?.redirect).toBe("manual");
      expect(init?.headers).toEqual({
        "x-api-key": "secret-key",
        Accept: "application/json",
        "User-Agent": "my-app/1.0",
        "Accept-Language": "en",
      });
    });

    it("should omit empty query string when all params are undefined", async () => {
      const mockFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(createJsonResponse({ country: [] }));
      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app/1.0",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      await client.get("/search/countries", { unused: undefined });
      expect(mockFetch.mock.calls[0][0]).toBe("https://api.setlist.fm/rest/1.0/search/countries");
    });
  });

  describe("Redirect Safety", () => {
    it("should follow same-origin redirects and block cross-origin redirects", async () => {
      const mockFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { location: "/rest/1.0/artist/canonical" },
          }),
        )
        .mockResolvedValueOnce(createJsonResponse({ name: "Canonical" }));

      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      const data = await client.get<{ name: string }>("/artist/alias");
      expect(data.name).toBe("Canonical");
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[1][0]).toBe("https://api.setlist.fm/rest/1.0/artist/canonical");

      mockFetch.mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.example/capture" },
        }),
      );

      await expect(client.get("/artist/evil")).rejects.toThrow(
        "Cross-origin redirect blocked to prevent API key exposure",
      );
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it("should handle redirects without location, invalid location, and redirect loops", async () => {
      const mockFetch = vi.fn<typeof fetch>();
      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      // Redirect without Location header falls through to non-ok error handling
      mockFetch.mockResolvedValueOnce(new Response("Redirect without location", { status: 302 }));
      await expect(client.get("/artist/no-loc")).rejects.toThrow(SetlistFMAPIError);

      // Invalid redirect location
      mockFetch.mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: "http://[::1" },
        }),
      );
      await expect(client.get("/artist/bad-loc")).rejects.toThrow(
        "Invalid redirect location header",
      );

      // Redirect loop exceeding cap (4 consecutive 302s)
      mockFetch
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { location: "/rest/1.0/a" },
          }),
        )
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { location: "/rest/1.0/b" },
          }),
        )
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { location: "/rest/1.0/c" },
          }),
        )
        .mockResolvedValueOnce(
          new Response(null, {
            status: 302,
            headers: { location: "/rest/1.0/d" },
          }),
        );
      await expect(client.get("/artist/loop")).rejects.toThrow("Too many redirects");
    });

    it("should cancel discarded redirect response bodies across follow and error paths", async () => {
      const cancelReasons: Array<string> = [];
      const createTrackableRedirect = (
        label: string,
        location: string,
        failCancel = false,
      ): Response => {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(`redirect-body-${label}`));
          },
          cancel() {
            cancelReasons.push(label);
            if (failCancel) {
              return Promise.reject(new Error("cancel failed"));
            }
            return Promise.resolve();
          },
        });
        return new Response(stream, {
          status: 302,
          headers: { location },
        });
      };

      const mockFetch = vi
        .fn<typeof fetch>()
        // Same-origin redirect with body that rejects on cancel (should still follow cleanly)
        .mockResolvedValueOnce(
          createTrackableRedirect("same-origin", "/rest/1.0/artist/final", true),
        )
        .mockResolvedValueOnce(createJsonResponse({ ok: true }))
        // Cross-origin redirect with body
        .mockResolvedValueOnce(createTrackableRedirect("cross-origin", "https://evil.example/leak"))
        // Invalid redirect location with body
        .mockResolvedValueOnce(createTrackableRedirect("invalid-loc", "http://[::1"))
        // Too many redirects with body
        .mockResolvedValueOnce(createTrackableRedirect("loop-1", "/rest/1.0/r1"))
        .mockResolvedValueOnce(createTrackableRedirect("loop-2", "/rest/1.0/r2"))
        .mockResolvedValueOnce(createTrackableRedirect("loop-3", "/rest/1.0/r3"))
        .mockResolvedValueOnce(createTrackableRedirect("loop-4", "/rest/1.0/r4"));

      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      await expect(client.get<{ ok: boolean }>("/artist/start")).resolves.toEqual({ ok: true });
      await expect(client.get("/artist/cross")).rejects.toThrow("Cross-origin redirect blocked");
      await expect(client.get("/artist/bad")).rejects.toThrow("Invalid redirect location header");
      await expect(client.get("/artist/loop")).rejects.toThrow("Too many redirects");

      expect(cancelReasons).toEqual([
        "same-origin",
        "cross-origin",
        "invalid-loc",
        "loop-1",
        "loop-2",
        "loop-3",
        "loop-4",
      ]);
    });
  });

  describe("Error Mapping, Payloads & Cancellation", () => {
    it("should map HTTP error codes and parse Setlist.fm message/error/status/text payloads", async () => {
      const mockFetch = vi.fn<typeof fetch>();
      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      mockFetch.mockResolvedValueOnce(
        createJsonResponse({ code: 404, status: "Not Found", message: "not found" }, 404),
      );
      await expect(client.get("/artist/123")).rejects.toBeInstanceOf(NotFoundError);

      mockFetch.mockResolvedValueOnce(createJsonResponse({ error: "Invalid key" }, 401));
      await expect(client.get("/artist/123")).rejects.toBeInstanceOf(AuthenticationError);

      mockFetch.mockResolvedValueOnce(createJsonResponse({ status: "Forbidden" }, 403));
      const forbiddenErr = (await client.get("/artist/123").catch((e) => e)) as AuthenticationError;
      expect(forbiddenErr).toBeInstanceOf(AuthenticationError);
      expect(forbiddenErr.statusCode).toBe(403);
      expect(forbiddenErr.message).toBe("Forbidden");

      mockFetch.mockResolvedValueOnce(
        createJsonResponse({ message: "Too many" }, 429, { "retry-after": "2" }),
      );
      const rateErr = (await client.get("/search/artists").catch((e) => e)) as RateLimitError;
      expect(rateErr).toBeInstanceOf(RateLimitError);
      expect(rateErr.retryAfter).toBe(2000);

      const futureDate = new Date(Date.now() + 5000).toUTCString();
      mockFetch.mockResolvedValueOnce(
        createJsonResponse({ message: "Too many" }, 429, { "retry-after": futureDate }),
      );
      const dateRateErr = (await client.get("/search/artists").catch((e) => e)) as RateLimitError;
      expect(dateRateErr).toBeInstanceOf(RateLimitError);
      expect(dateRateErr.retryAfter).toBeGreaterThanOrEqual(0);

      mockFetch.mockResolvedValueOnce(
        createJsonResponse({ message: "Too many" }, 429, { "retry-after": "invalid" }),
      );
      const invalidRateErr = (await client
        .get("/search/artists")
        .catch((e) => e)) as RateLimitError;
      expect(invalidRateErr.retryAfter).toBeUndefined();

      mockFetch.mockResolvedValueOnce(
        new Response("Gateway down", { status: 502, statusText: "Bad Gateway" }),
      );
      const serverErr = (await client.get("/search/artists").catch((e) => e)) as ServerError;
      expect(serverErr).toBeInstanceOf(ServerError);
      expect(serverErr.statusCode).toBe(502);
      expect(serverErr.message).toBe("Gateway down");

      mockFetch.mockResolvedValueOnce(new Response("", { status: 500, statusText: "" }));
      const emptyErr = (await client.get("/search/artists").catch((e) => e)) as ServerError;
      expect(emptyErr).toBeInstanceOf(ServerError);
      expect(emptyErr.message).toBe("Request failed with status code 500");
    });

    it("should reject empty or invalid JSON on 200 responses", async () => {
      const mockFetch = vi.fn<typeof fetch>();
      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app",
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      mockFetch.mockResolvedValueOnce(new Response("", { status: 200 }));
      await expect(client.get("/artist/123")).rejects.toThrow("Empty response received from API");

      mockFetch.mockResolvedValueOnce(new Response("not-json", { status: 200 }));
      await expect(client.get("/artist/123")).rejects.toThrow(
        "Invalid JSON response received from API",
      );
    });

    it("should handle timeouts, external AbortSignal, and network errors", async () => {
      const mockFetch = vi.fn<typeof fetch>();
      const client = new HttpClient({
        apiKey: "secret-key",
        userAgent: "my-app",
        timeout: 30,
        rateLimit: { profile: RateLimitProfile.DISABLED },
        fetch: mockFetch,
      });

      // Simulated slow request aborted by client timeout
      mockFetch.mockImplementationOnce(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          }),
      );
      await expect(client.get("/artist/slow")).rejects.toBeInstanceOf(TimeoutError);

      // Already aborted external signal rejects before touching fetch or rate limiter
      const preAborted = new AbortController();
      preAborted.abort();
      const callsBeforePreAbort = mockFetch.mock.calls.length;
      await expect(
        client.get("/artist/aborted", undefined, { signal: preAborted.signal }),
      ).rejects.toThrow("Request was aborted");
      expect(mockFetch).toHaveBeenCalledTimes(callsBeforePreAbort);

      // External signal aborted mid-flight
      const midAbort = new AbortController();
      mockFetch.mockImplementationOnce(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError")),
            );
            setTimeout(() => midAbort.abort(), 5);
          }),
      );
      await expect(
        client.get("/artist/mid-abort", undefined, { signal: midAbort.signal, timeout: 5000 }),
      ).rejects.toThrow("Request was aborted");

      // Generic network error & non-Error throw
      mockFetch.mockRejectedValueOnce(new TypeError("fetch failed"));
      await expect(client.get("/artist/net")).rejects.toThrow("fetch failed");

      mockFetch.mockRejectedValueOnce("unknown-failure");
      await expect(client.get("/artist/unknown")).rejects.toThrow("No response received from API");
    });

    it("should reject immediately when aborted while queued in the rate limiter without wasting a slot", async () => {
      vi.useFakeTimers();
      try {
        const mockFetch = vi
          .fn<typeof fetch>()
          .mockImplementation(() => Promise.resolve(createJsonResponse({ ok: true })));
        const client = new HttpClient({
          apiKey: "secret-key",
          userAgent: "my-app",
          rateLimit: {
            profile: RateLimitProfile.STANDARD,
            requestsPerSecond: 1,
            requestsPerDay: 10,
          },
          fetch: mockFetch,
        });

        // Consume the single slot in the current second
        await client.get("/artist/1");
        expect(mockFetch).toHaveBeenCalledTimes(1);

        // Queue a request and abort it before the next window opens
        const controller = new AbortController();
        const canceled = client.get("/artist/2", undefined, { signal: controller.signal });
        expect(client.getRateLimitStatus().queueSize).toBe(1);

        controller.abort();
        await expect(canceled).rejects.toThrow("Request was aborted");
        expect(client.getRateLimitStatus().queueSize).toBe(0);
        expect(mockFetch).toHaveBeenCalledTimes(1);

        // A subsequent request takes the very next window without delay from the canceled request
        const nextPromise = client.get<{ ok: boolean }>("/artist/3");
        await vi.advanceTimersByTimeAsync(1000);
        await expect(nextPromise).resolves.toEqual({ ok: true });
        expect(mockFetch).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
