/**
 * @file metadata.ts
 * @description Metadata utilities for setlist.fm API responses and library information.
 * @author tkozzer
 * @module metadata
 */

declare const __SETLISTFM_TS_VERSION__: string | undefined;

const FALLBACK_VERSION = "0.7.6";

/**
 * API response metadata.
 */
export type ResponseMetadata = {
  /** Timestamp when the response was generated */
  timestamp: string;
  /** API version used */
  apiVersion: string;
  /** Request ID for debugging */
  requestId?: string;
};

/**
 * Library version and build information.
 */
export type LibraryInfo = {
  /** Library version */
  version: string;
  /** Library name */
  name: string;
  /** Build timestamp */
  buildTime?: string;
  /** Git commit hash */
  commit?: string;
};

/**
 * Creates response metadata from HTTP headers and other sources.
 *
 * @param {Record<string, string>} headers - HTTP response headers.
 * @param {string} [apiVersion] - API version used for the request.
 * @returns {ResponseMetadata} Response metadata object.
 */
export function createResponseMetadata(
  headers: Record<string, string>,
  apiVersion = "1.0",
): ResponseMetadata {
  const metadata: ResponseMetadata = {
    timestamp: new Date().toISOString(),
    apiVersion,
  };

  const requestId = headers["x-request-id"] ?? headers["X-Request-Id"];
  if (requestId) {
    metadata.requestId = requestId;
  }

  return metadata;
}

/**
 * Gets library information.
 *
 * @returns {LibraryInfo} Library version and build information.
 */
export function getLibraryInfo(): LibraryInfo {
  const version = typeof __SETLISTFM_TS_VERSION__ === "string"
    ? __SETLISTFM_TS_VERSION__
    : FALLBACK_VERSION;

  return {
    name: "setlistfm-ts",
    version,
    buildTime: undefined,
    commit: undefined,
  };
}
