/**
 * @file metadata.test.ts
 * @description Tests for metadata utilities.
 * @author tkozzer
 * @module shared/metadata
 */

import type { LibraryInfo, ResponseMetadata } from "../metadata";

import { describe, expect, it } from "vite-plus/test";

import { createResponseMetadata, getLibraryInfo } from "../metadata";

describe("Metadata Utilities", () => {
  describe("createResponseMetadata", () => {
    it("should create metadata with default API version", () => {
      const result = createResponseMetadata({});

      expect(result).toMatchObject({
        apiVersion: "1.0",
        timestamp: expect.any(String),
      });
      expect(result.requestId).toBeUndefined();
    });

    it("should create metadata with custom API version", () => {
      const result = createResponseMetadata({}, "2.0");
      expect(result.apiVersion).toBe("2.0");
    });

    it("should include request ID from lowercase or title-case headers", () => {
      expect(createResponseMetadata({ "x-request-id": "req-123" }).requestId).toBe("req-123");
      expect(createResponseMetadata({ "X-Request-Id": "req-456" }).requestId).toBe("req-456");
    });

    it("should generate valid ISO timestamp", () => {
      const result = createResponseMetadata({});
      expect(() => new Date(result.timestamp)).not.toThrow();
      expect(result.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });
  });

  describe("getLibraryInfo", () => {
    it("should return current library version and name", () => {
      const result = getLibraryInfo();

      expect(result).toEqual({
        name: "setlistfm-ts",
        version: "0.7.6",
        buildTime: undefined,
        commit: undefined,
      });
    });

    it("should return consistent library info", () => {
      expect(getLibraryInfo()).toEqual(getLibraryInfo());
    });
  });

  describe("Type definitions", () => {
    it("should support ResponseMetadata and LibraryInfo types", () => {
      const metadata: ResponseMetadata = {
        timestamp: "2025-01-01T00:00:00.000Z",
        apiVersion: "1.0",
        requestId: "req-123",
      };
      const libraryInfo: LibraryInfo = {
        name: "setlistfm-ts",
        version: "0.7.6",
        buildTime: "2025-01-01T00:00:00.000Z",
        commit: "abc123",
      };

      expect(metadata.requestId).toBe("req-123");
      expect(libraryInfo.commit).toBe("abc123");
    });
  });
});
