/**
 * @file pagination.test.ts
 * @description Tests for pagination utilities.
 * @author tkozzer
 * @module shared/pagination
 */

import type { ExtendedPaginationParams, PaginationInfo } from "../pagination";
import type { PaginatedResponse, PaginationMetadata } from "../types";

import { describe, expect, it } from "vite-plus/test";

import {
  delay,
  extractPaginationInfo,
  getNextPageParams,
  getPrevPageParams,
  validatePaginationParams,
} from "../pagination";

describe("Pagination Utilities", () => {
  describe("extractPaginationInfo", () => {
    it("should extract pagination info from PaginatedResponse and raw SDK responses", () => {
      const response: PaginatedResponse<unknown[]> = {
        page: 2,
        total: 150,
        itemsPerPage: 25,
        data: [],
      };

      expect(extractPaginationInfo(response)).toEqual({
        currentPage: 2,
        totalItems: 150,
        itemsPerPage: 25,
        totalPages: 6,
        hasNextPage: true,
        hasPrevPage: true,
      });

      // Works directly with setlist.fm responses without a `.data` property
      const sdkResponse: PaginationMetadata & { setlist: unknown[] } = {
        page: 1,
        total: 42,
        itemsPerPage: 20,
        setlist: [],
      };
      expect(extractPaginationInfo(sdkResponse)).toEqual({
        currentPage: 1,
        totalItems: 42,
        itemsPerPage: 20,
        totalPages: 3,
        hasNextPage: true,
        hasPrevPage: false,
      });
    });

    it("should handle last page, single page, empty results, and zero itemsPerPage safely", () => {
      expect(extractPaginationInfo({ page: 5, total: 50, itemsPerPage: 10 })).toEqual({
        currentPage: 5,
        totalItems: 50,
        itemsPerPage: 10,
        totalPages: 5,
        hasNextPage: false,
        hasPrevPage: true,
      });

      expect(extractPaginationInfo({ page: 1, total: 5, itemsPerPage: 10 })).toEqual({
        currentPage: 1,
        totalItems: 5,
        itemsPerPage: 10,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      });

      expect(extractPaginationInfo({ page: 1, total: 0, itemsPerPage: 0 })).toEqual({
        currentPage: 1,
        totalItems: 0,
        itemsPerPage: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false,
      });
    });
  });

  describe("getNextPageParams & getPrevPageParams", () => {
    it("should compute next and previous page params", () => {
      const middle: PaginationInfo = {
        currentPage: 2,
        totalItems: 150,
        itemsPerPage: 25,
        totalPages: 6,
        hasNextPage: true,
        hasPrevPage: true,
      };
      expect(getNextPageParams(middle)).toEqual({ p: 3 });
      expect(getPrevPageParams(middle)).toEqual({ p: 1 });

      const first: PaginationInfo = { ...middle, currentPage: 1, hasPrevPage: false };
      expect(getPrevPageParams(first)).toBeNull();

      const last: PaginationInfo = { ...middle, currentPage: 6, hasNextPage: false };
      expect(getNextPageParams(last)).toBeNull();
    });
  });

  describe("validatePaginationParams", () => {
    it("should accept valid pagination params and reject invalid ones", () => {
      expect(() => validatePaginationParams({ p: 1 })).not.toThrow();
      expect(() => validatePaginationParams({})).not.toThrow();
      expect(() => validatePaginationParams({ p: 0 })).toThrow(
        "Page number must be greater than 0",
      );
      expect(() => validatePaginationParams({ p: -1 })).toThrow(
        "Page number must be greater than 0",
      );
      expect(() => validatePaginationParams({ p: 1.5 })).toThrow(TypeError);
    });
  });

  describe("delay", () => {
    it("should resolve after specified time", async () => {
      const start = Date.now();
      await delay(30);
      expect(Date.now() - start).toBeGreaterThanOrEqual(20);
    });
  });

  describe("ExtendedPaginationParams type", () => {
    it("should extend basic pagination params", () => {
      const params: ExtendedPaginationParams = { p: 1, maxPages: 10, delay: 500 };
      expect(params).toEqual({ p: 1, maxPages: 10, delay: 500 });
    });
  });
});
