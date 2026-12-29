/**
 * @file error.ts
 * @description Unified error hierarchy and response error mapping for the setlist.fm API.
 * @author tkozzer
 * @module error
 */

/**
 * Base error class for all setlistfm-ts errors.
 */
export class SetlistFMError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly response?: unknown,
    public readonly endpoint?: string,
  ) {
    super(message);
    this.name = "SetlistFMError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Base error class for setlist.fm API errors.
 * Extends {@link SetlistFMError} so callers catching either base class handle all SDK errors.
 */
export class SetlistFMAPIError extends SetlistFMError {
  constructor(
    message: string,
    statusCode?: number,
    endpoint?: string,
    response?: unknown,
  ) {
    super(message, statusCode, response, endpoint);
    this.name = "SetlistFMAPIError";
  }
}

/**
 * Error thrown when authentication or authorization fails (401/403).
 */
export class AuthenticationError extends SetlistFMAPIError {
  constructor(
    message = "Invalid or missing API key",
    statusCode = 401,
    endpoint?: string,
    response?: unknown,
  ) {
    super(message, statusCode, endpoint, response);
    this.name = "AuthenticationError";
  }
}

/**
 * Error thrown when a resource is not found (404).
 */
export class NotFoundError extends SetlistFMAPIError {
  constructor(
    resource: string,
    identifier: string,
    endpoint?: string,
    response?: unknown,
  ) {
    super(`${resource} with identifier '${identifier}' not found`, 404, endpoint, response);
    this.name = "NotFoundError";
  }
}

/**
 * Error thrown when rate limits are exceeded (429).
 */
export class RateLimitError extends SetlistFMAPIError {
  constructor(
    message = "Rate limit exceeded",
    endpoint?: string,
    response?: unknown,
    public readonly retryAfter?: number,
  ) {
    super(message, 429, endpoint, response);
    this.name = "RateLimitError";
  }
}

/**
 * Error thrown when request input or API validation fails (400).
 */
export class ValidationError extends SetlistFMAPIError {
  constructor(
    message: string,
    public readonly field?: string,
    endpoint?: string,
    response?: unknown,
  ) {
    super(message, 400, endpoint, response);
    this.name = "ValidationError";
  }
}

/**
 * Error thrown when the upstream server encounters an error (5xx).
 */
export class ServerError extends SetlistFMAPIError {
  constructor(
    message = "Internal server error",
    statusCode = 500,
    endpoint?: string,
    response?: unknown,
  ) {
    super(message, statusCode, endpoint, response);
    this.name = "ServerError";
  }
}

/**
 * Error thrown when an HTTP request exceeds its configured timeout.
 */
export class TimeoutError extends SetlistFMAPIError {
  constructor(message = "Request timed out", endpoint?: string) {
    super(message, undefined, endpoint);
    this.name = "TimeoutError";
  }
}

/**
 * Extracts a human-readable resource and identifier pair from an endpoint path for 404 errors.
 *
 * @param {string} [endpoint] - API endpoint path (with or without query string).
 * @returns {{ resource: string; identifier: string }} Extracted resource and identifier.
 */
function extractNotFoundContext(endpoint?: string): { resource: string; identifier: string } {
  if (!endpoint) {
    return { resource: "Resource", identifier: "unknown" };
  }

  const pathname = endpoint.split("?")[0] ?? "";
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length < 2) {
    return { resource: "Resource", identifier: parts[0] || "unknown" };
  }

  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];

  // For sub-resource routes like /artist/{mbid}/setlists or /user/{userId}/attended
  if (parts.length >= 3 && (last === "setlists" || last === "attended" || last === "edited")) {
    return {
      resource: parts[parts.length - 3] || "Resource",
      identifier: decodePathSegment(prev),
    };
  }

  return {
    resource: prev || "Resource",
    identifier: decodePathSegment(last),
  };
}

/**
 * Safely decodes a URI path segment without throwing on malformed percent-encoding.
 *
 * @param {string} value - Raw path segment.
 * @returns {string} Decoded path segment or original value.
 */
function decodePathSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  }
  catch {
    return value;
  }
}

/**
 * Creates an appropriate typed error instance based on the HTTP status code.
 *
 * @param {number} statusCode - HTTP status code.
 * @param {string} message - Error message.
 * @param {string} [endpoint] - API endpoint that caused the error.
 * @param {unknown} [response] - Raw response payload.
 * @param {number} [retryAfter] - Optional retry delay in milliseconds (for 429 responses).
 * @returns {SetlistFMAPIError} A typed error subclass matching the HTTP status code.
 */
export function createErrorFromResponse(
  statusCode: number,
  message: string,
  endpoint?: string,
  response?: unknown,
  retryAfter?: number,
): SetlistFMAPIError {
  switch (statusCode) {
    case 400:
      return new ValidationError(message, undefined, endpoint, response);
    case 401:
    case 403:
      return new AuthenticationError(message, statusCode, endpoint, response);
    case 404: {
      const { resource, identifier } = extractNotFoundContext(endpoint);
      return new NotFoundError(resource, identifier, endpoint, response);
    }
    case 429:
      return new RateLimitError(message, endpoint, response, retryAfter);
    case 500:
    case 502:
    case 503:
    case 504:
      return new ServerError(message, statusCode, endpoint, response);
    default:
      if (statusCode >= 500 && statusCode < 600) {
        return new ServerError(message, statusCode, endpoint, response);
      }
      return new SetlistFMAPIError(message, statusCode, endpoint, response);
  }
}

/**
 * Normalizes unexpected errors thrown by endpoint HTTP calls into typed SDK errors.
 *
 * Re-throws existing {@link SetlistFMError} and standard `Error` instances unchanged,
 * and maps plain error-like objects using {@link createErrorFromResponse}.
 *
 * @param {unknown} error - Caught error value.
 * @param {string} endpoint - Endpoint path for error context.
 * @param {string} fallbackMessage - Default error message when none is present.
 * @returns {never} Always throws a normalized error.
 */
export function handleEndpointError(
  error: unknown,
  endpoint: string,
  fallbackMessage: string,
): never {
  if (error instanceof SetlistFMError || error instanceof Error) {
    throw error;
  }

  const record = typeof error === "object" && error !== null
    ? error as Record<string, unknown>
    : {};

  const statusCode = typeof record.statusCode === "number"
    ? record.statusCode
    : 500;
  const message = typeof record.message === "string" && record.message.length > 0
    ? record.message
    : fallbackMessage;

  throw createErrorFromResponse(statusCode, message, endpoint, record.response);
}
