/**
 * @file http.ts
 * @description Zero-dependency native Fetch HTTP client for the setlist.fm REST API.
 * @author tkozzer
 * @module http
 */

import type { RateLimitConfig } from "./rateLimiter";

import {
  createErrorFromResponse,
  SetlistFMAPIError,
  SetlistFMError,
  TimeoutError,
  ValidationError,
} from "@shared/error";
import { LanguageSchema } from "@shared/validation";
import { RateLimiter } from "./rateLimiter";

export { SetlistFMError };

/** Base URL for the setlist.fm REST API v1.0 */
export const API_BASE_URL = "https://api.setlist.fm/rest/1.0";

/** Default timeout for API requests in milliseconds */
export const DEFAULT_TIMEOUT = 10000;

const MAX_SAME_ORIGIN_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Query parameter value types accepted by {@link HttpClient.get}.
 */
export type QueryParamValue = string | number | boolean | undefined;

/**
 * Per-request options supported by {@link HttpClient.get}.
 */
export type HttpRequestOptions = {
  /** Optional external AbortSignal to cancel the request */
  signal?: AbortSignal;
  /** Optional per-request timeout override in milliseconds */
  timeout?: number;
};

/**
 * Configuration options for the HTTP client.
 */
export type HttpClientConfig = {
  /** API key for authentication */
  apiKey: string;
  /** User agent string for identifying your application */
  userAgent: string;
  /** Request timeout in milliseconds (defaults to 10000; set to 0 to disable) */
  timeout?: number;
  /** Language code for internationalization (e.g., "en", "es", "fr") */
  language?: string;
  /** Base URL override (defaults to `https://api.setlist.fm/rest/1.0`) */
  baseUrl?: string;
  /** Rate limiting configuration (required) */
  rateLimit: RateLimitConfig;
  /** Optional custom fetch implementation (defaults to global `fetch`) */
  fetch?: typeof globalThis.fetch;
};

/**
 * Validates and normalizes an HTTP(S) base URL.
 *
 * @param {string} baseUrl - Raw base URL string.
 * @returns {string} Normalized base URL without trailing slash.
 */
function normalizeBaseUrl(baseUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ValidationError("Base URL must be a valid http or https URL", "baseUrl");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError("Base URL must use http or https protocol", "baseUrl");
  }

  return parsed.toString().replace(/\/+$/, "");
}

/**
 * Extracts a descriptive error message from a parsed API error body.
 * Supports both Setlist.fm's `{ code, status, message }` format and `{ error }` payloads.
 *
 * @param {unknown} body - Parsed JSON or text response payload.
 * @param {Response} response - Native Fetch response.
 * @returns {string} Best-effort human-readable error message.
 */
function extractErrorMessage(body: unknown, response: Response): string {
  if (typeof body === "object" && body !== null) {
    const record = body as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }
    if (typeof record.error === "string" && record.error.trim().length > 0) {
      return record.error;
    }
    if (typeof record.status === "string" && record.status.trim().length > 0) {
      return record.status;
    }
  } else if (typeof body === "string" && body.trim().length > 0) {
    return body.trim();
  }

  return response.statusText || `Request failed with status code ${response.status}`;
}

/**
 * Parses an HTTP `Retry-After` header into milliseconds when present.
 *
 * @param {string | null} headerValue - Raw `Retry-After` header value.
 * @returns {number | undefined} Retry delay in milliseconds, or undefined if absent/unparseable.
 */
function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) {
    return undefined;
  }

  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }

  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }

  return undefined;
}

/**
 * Safely cancels a discarded Fetch response body so the underlying connection can be released.
 *
 * @param {Response} response - Discarded Fetch response.
 * @returns {Promise<void>} Resolves once body cancellation completes or is ignored.
 */
async function cancelResponseBody(response: Response): Promise<void> {
  if (!response.body || response.bodyUsed) {
    return;
  }

  try {
    await response.body.cancel();
  } catch {
    // Ignore cancellation errors on already-closed or locked streams.
  }
}

/**
 * Reads a Fetch response body as JSON when possible, falling back to plain text.
 *
 * @param {Response} response - Fetch response object.
 * @returns {Promise<unknown>} Parsed JSON, plain text, or undefined for empty bodies.
 */
async function readResponsePayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) {
    return undefined;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * HTTP client for the setlist.fm API built on native `fetch`, `URL`, `URLSearchParams`,
 * and `AbortController` with atomic rate limiting and cross-origin redirect protection.
 */
export class HttpClient {
  private readonly apiKey: string;
  private readonly userAgent: string;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly rateLimiter: RateLimiter;
  private readonly fetchImpl: typeof globalThis.fetch;
  private language?: string;

  constructor(config: HttpClientConfig) {
    const apiKey = typeof config.apiKey === "string" ? config.apiKey.trim() : "";
    if (apiKey.length === 0) {
      throw new ValidationError("API key is required", "apiKey");
    }

    const userAgent = typeof config.userAgent === "string" ? config.userAgent.trim() : "";
    if (userAgent.length === 0) {
      throw new ValidationError("User agent is required", "userAgent");
    }

    const timeout = config.timeout ?? DEFAULT_TIMEOUT;
    if (typeof timeout !== "number" || !Number.isFinite(timeout) || timeout < 0) {
      throw new ValidationError("Timeout must be a non-negative finite number", "timeout");
    }

    if (config.language !== undefined) {
      const parsedLang = LanguageSchema.safeParse(config.language);
      if (!parsedLang.success) {
        throw new ValidationError(`Invalid language code: ${parsedLang.error.message}`, "language");
      }
      this.language = parsedLang.data;
    }

    const fetchFn = config.fetch ?? globalThis.fetch;
    if (typeof fetchFn !== "function") {
      throw new SetlistFMError("Global fetch API is not available in this runtime");
    }

    this.apiKey = apiKey;
    this.userAgent = userAgent;
    this.timeout = timeout;
    this.baseUrl = normalizeBaseUrl(config.baseUrl ?? API_BASE_URL);
    this.rateLimiter = new RateLimiter(config.rateLimit);
    this.fetchImpl = fetchFn;
  }

  /**
   * Makes an authenticated GET request to the specified setlist.fm API endpoint.
   *
   * @param {string} endpoint - Relative endpoint path (e.g., `"/artist/1234-abcd"`).
   * @param {Record<string, QueryParamValue>} [params] - Optional query parameters.
   * @param {HttpRequestOptions} [options] - Optional per-request AbortSignal and timeout overrides.
   * @returns {Promise<T>} Parsed JSON response data.
   * @throws {SetlistFMAPIError} Typed API error subclass on HTTP, redirect, timeout, or network failure.
   */
  async get<T = unknown>(
    endpoint: string,
    params?: Record<string, QueryParamValue>,
    options?: HttpRequestOptions,
  ): Promise<T> {
    const externalSignal = options?.signal;
    if (externalSignal?.aborted) {
      throw new SetlistFMAPIError("Request was aborted", undefined, endpoint);
    }

    try {
      await this.rateLimiter.waitForNextSlot(externalSignal);
    } catch (error) {
      if (externalSignal?.aborted) {
        throw new SetlistFMAPIError("Request was aborted", undefined, endpoint);
      }
      throw error;
    }

    const url = this.buildRequestUrl(endpoint, params);
    const timeoutMs = options?.timeout ?? this.timeout;
    const headers = this.buildHeaders();

    const controller = new AbortController();
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const onExternalAbort = (): void => {
      controller.abort(externalSignal?.reason);
    };

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort(externalSignal.reason);
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort(new TimeoutError(`Request timed out after ${timeoutMs}ms`, endpoint));
      }, timeoutMs);
    }

    try {
      const response = await this.fetchWithSafeRedirects(url, headers, controller.signal, endpoint);

      if (!response.ok) {
        const errorBody = await readResponsePayload(response);
        const errorMessage = extractErrorMessage(errorBody, response);
        const retryAfter =
          response.status === 429
            ? parseRetryAfterMs(response.headers.get("retry-after"))
            : undefined;
        throw createErrorFromResponse(
          response.status,
          errorMessage,
          endpoint,
          errorBody,
          retryAfter,
        );
      }

      const content = await response.text();
      if (content.length === 0) {
        throw new SetlistFMAPIError("Empty response received from API", response.status, endpoint);
      }

      try {
        return JSON.parse(content) as T;
      } catch {
        throw new SetlistFMAPIError(
          "Invalid JSON response received from API",
          response.status,
          endpoint,
          content,
        );
      }
    } catch (error) {
      if (error instanceof SetlistFMError) {
        throw error;
      }
      if (timedOut) {
        throw new TimeoutError(`Request timed out after ${timeoutMs}ms`, endpoint);
      }
      if (controller.signal.aborted) {
        throw new SetlistFMAPIError("Request was aborted", undefined, endpoint);
      }
      const message =
        error instanceof Error && error.message ? error.message : "No response received from API";
      throw new SetlistFMAPIError(message, undefined, endpoint);
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  /**
   * Updates the `Accept-Language` header for subsequent requests.
   *
   * @param {string} language - Two-letter lowercase ISO 639-1 language code (e.g., `"en"`, `"es"`, `"fr"`).
   */
  setLanguage(language: string): void {
    const parsedLang = LanguageSchema.safeParse(language);
    if (!parsedLang.success) {
      throw new ValidationError(`Invalid language code: ${parsedLang.error.message}`, "language");
    }
    this.language = parsedLang.data;
  }

  /**
   * Gets the configured language code, if any.
   *
   * @returns {string | undefined} Current `Accept-Language` code.
   */
  getLanguage(): string | undefined {
    return this.language;
  }

  /**
   * Gets the base URL being used for API requests.
   *
   * @returns {string} The normalized API base URL.
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }

  /**
   * Gets the rate limiter instance.
   *
   * @returns {RateLimiter} The rate limiter instance.
   */
  getRateLimiter(): RateLimiter {
    return this.rateLimiter;
  }

  /**
   * Gets the current rate limit status.
   *
   * @returns {ReturnType<RateLimiter["getStatus"]>} Rate limit status snapshot.
   */
  getRateLimitStatus(): ReturnType<RateLimiter["getStatus"]> {
    return this.rateLimiter.getStatus();
  }

  /**
   * Builds a full request URL with serialized query parameters.
   *
   * @param {string} endpoint - Relative endpoint path.
   * @param {Record<string, QueryParamValue>} [params] - Optional query parameters.
   * @returns {URL} Constructed request URL.
   */
  private buildRequestUrl(endpoint: string, params?: Record<string, QueryParamValue>): URL {
    const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const url = new URL(`${this.baseUrl}${normalizedEndpoint}`);

    if (params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          searchParams.set(key, String(value));
        }
      }
      const query = searchParams.toString();
      if (query.length > 0) {
        url.search = query;
      }
    }

    return url;
  }

  /**
   * Constructs authenticated headers for outgoing requests.
   *
   * @returns {Record<string, string>} Header map.
   */
  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "x-api-key": this.apiKey,
      Accept: "application/json",
      "User-Agent": this.userAgent,
    };

    if (this.language) {
      headers["Accept-Language"] = this.language;
    }

    return headers;
  }

  /**
   * Executes `fetch` with manual redirect handling so `x-api-key` is never leaked to cross-origin redirect targets.
   *
   * @param {URL} initialUrl - Initial request URL.
   * @param {Record<string, string>} headers - Request headers.
   * @param {AbortSignal} signal - AbortSignal for timeout/cancellation.
   * @param {string} endpoint - Endpoint identifier for error context.
   * @returns {Promise<Response>} Final HTTP response.
   */
  private async fetchWithSafeRedirects(
    initialUrl: URL,
    headers: Record<string, string>,
    signal: AbortSignal,
    endpoint: string,
  ): Promise<Response> {
    let currentUrl = initialUrl;

    for (let redirectCount = 0; redirectCount <= MAX_SAME_ORIGIN_REDIRECTS; redirectCount++) {
      const response = await this.fetchImpl(currentUrl.toString(), {
        method: "GET",
        headers,
        signal,
        redirect: "manual",
      });

      if (!REDIRECT_STATUSES.has(response.status)) {
        return response;
      }

      const location = response.headers.get("location");
      if (!location) {
        return response;
      }

      // Release the discarded redirect body stream before following or rejecting
      await cancelResponseBody(response);

      if (redirectCount === MAX_SAME_ORIGIN_REDIRECTS) {
        throw new SetlistFMAPIError("Too many redirects", response.status, endpoint);
      }

      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        throw new SetlistFMAPIError("Invalid redirect location header", response.status, endpoint);
      }

      if (nextUrl.origin !== initialUrl.origin) {
        throw new SetlistFMAPIError(
          "Cross-origin redirect blocked to prevent API key exposure",
          response.status,
          endpoint,
        );
      }

      currentUrl = nextUrl;
    }

    /* v8 ignore next */
    throw new SetlistFMAPIError("Too many redirects", undefined, endpoint);
  }
}
