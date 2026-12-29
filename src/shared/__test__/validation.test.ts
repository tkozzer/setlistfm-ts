/**
 * @file validation.test.ts
 * @description Test suite for zero-dependency native validation utilities and shared schemas.
 * @author tkozzer
 * @module validation
 */

import { describe, expect, it } from "vitest";

import { ValidationError } from "../error";
import {
  CountryCodeSchema,
  createSchema,
  DateRangeSchema,
  DateSchema,
  ExtendedPaginationSchema,
  fail,
  isValidCalendarDate,
  isValidUtcDateTime,
  LanguageSchema,
  MbidSchema,
  NonEmptyStringSchema,
  ok,
  OptionalStringSchema,
  PaginationSchema,
  safeValidate,
  SchemaError,
  SortOrderSchema,
  UrlSchema,
  validateArray,
  validateInteger,
  validateWithSchema,
} from "../validation";

describe("shared validation schemas", () => {
  describe("MbidSchema", () => {
    it("should validate correct MBID format", () => {
      const validMbids = [
        "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
        "B10BBBFC-CF9E-42E0-BE17-E2C3E1D2600D",
        "550e8400-e29b-41d4-a716-446655440000",
      ];

      for (const mbid of validMbids) {
        expect(() => MbidSchema.parse(mbid)).not.toThrow();
      }
    });

    it("should reject invalid MBID formats and non-strings", () => {
      const invalidMbids = [
        "",
        "invalid-mbid",
        "b10bbbfc-cf9e-42e0-be17",
        "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d-extra",
        "g10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
        123,
        null,
      ];

      for (const mbid of invalidMbids) {
        expect(() => MbidSchema.parse(mbid)).toThrow(SchemaError);
      }
    });
  });

  describe("CountryCodeSchema", () => {
    it("should accept valid ISO 3166-1 alpha-2 codes and reject invalid ones", () => {
      expect(CountryCodeSchema.parse("US")).toBe("US");
      expect(CountryCodeSchema.parse("GB")).toBe("GB");
      expect(() => CountryCodeSchema.parse("us")).toThrow(SchemaError);
      expect(() => CountryCodeSchema.parse("USA")).toThrow(SchemaError);
      expect(() => CountryCodeSchema.parse(12)).toThrow(SchemaError);
    });
  });

  describe("PaginationSchema & ExtendedPaginationSchema", () => {
    it("should validate correct pagination params", () => {
      for (const params of [
        {},
        { p: 1 },
        { p: 5 },
        { p: 100 },
      ]) {
        expect(() => PaginationSchema.parse(params)).not.toThrow();
      }
      for (const params of [
        {},
        { p: 1 },
        { p: 5, itemsPerPage: 20 },
        { itemsPerPage: 100 },
      ]) {
        expect(() => ExtendedPaginationSchema.parse(params)).not.toThrow();
      }
    });

    it("should reject invalid pagination params", () => {
      for (const params of [
        null,
        "bad",
        { p: 0 },
        { p: -1 },
        { p: 1.5 },
        { p: "1" },
        { p: Number.NaN },
      ]) {
        expect(() => PaginationSchema.parse(params)).toThrow(SchemaError);
      }
      for (const params of [
        { p: 0 },
        { itemsPerPage: 0 },
        { itemsPerPage: -1 },
        { itemsPerPage: 101 },
        { itemsPerPage: 1.5 },
        { itemsPerPage: "20" },
      ]) {
        expect(() => ExtendedPaginationSchema.parse(params)).toThrow(SchemaError);
      }
    });
  });

  describe("LanguageSchema & SortOrderSchema", () => {
    it("should validate language codes", () => {
      for (const lang of ["en", "es", "fr", "de", "it"]) {
        expect(LanguageSchema.parse(lang)).toBe(lang);
      }
      for (const lang of ["", "e", "eng", "EN", "e1", "e-", 12]) {
        expect(() => LanguageSchema.parse(lang)).toThrow(SchemaError);
      }
    });

    it("should validate sort orders", () => {
      expect(SortOrderSchema.parse("asc")).toBe("asc");
      expect(SortOrderSchema.parse("desc")).toBe("desc");
      for (const order of ["", "ASC", "up", 1]) {
        expect(() => SortOrderSchema.parse(order)).toThrow(SchemaError);
      }
    });
  });

  describe("DateSchema & DateRangeSchema & calendar helpers", () => {
    it("should validate strict YYYY-MM-DD dates and reject rolled-over dates", () => {
      for (const date of ["2023-01-01", "2024-02-29", "1990-06-15"]) {
        expect(DateSchema.parse(date)).toBe(date);
      }

      for (const date of [
        "",
        "2023-1-1",
        "2023/01/01",
        "2023-13-01",
        "2023-02-30",
        "2023-02-29",
        20230101,
      ]) {
        expect(() => DateSchema.parse(date)).toThrow(SchemaError);
      }

      expect(isValidCalendarDate(2024, 2, 29)).toBe(true);
      expect(isValidCalendarDate(2025, 0, 1)).toBe(false);
      expect(isValidUtcDateTime(2025, 3, 9, 2, 30, 0)).toBe(true);
      expect(isValidUtcDateTime(2025, 3, 9, 24, 0, 0)).toBe(false);
      expect(isValidUtcDateTime(2025, 2, 30, 12, 0, 0)).toBe(false);
    });

    it("should validate date ranges", () => {
      for (const range of [
        {},
        { from: "2023-01-01" },
        { to: "2023-12-31" },
        { from: "2023-06-15", to: "2023-06-15" },
      ]) {
        expect(() => DateRangeSchema.parse(range)).not.toThrow();
      }

      for (const range of [
        null,
        { from: "bad" },
        { to: "bad" },
        { from: "2023-12-31", to: "2023-01-01" },
      ]) {
        expect(() => DateRangeSchema.parse(range)).toThrow(SchemaError);
      }
    });
  });

  describe("String & URL & utility helpers", () => {
    it("should validate NonEmptyStringSchema and OptionalStringSchema", () => {
      expect(NonEmptyStringSchema.parse("  hello  ")).toBe("hello");
      expect(() => NonEmptyStringSchema.parse("")).toThrow(SchemaError);
      expect(() => NonEmptyStringSchema.parse("   ")).toThrow(SchemaError);
      expect(() => NonEmptyStringSchema.parse(123)).toThrow(SchemaError);

      expect(OptionalStringSchema.parse(undefined)).toBeUndefined();
      expect(OptionalStringSchema.parse("  hi  ")).toBe("hi");
      expect(OptionalStringSchema.parse("   ")).toBe("");
      expect(() => OptionalStringSchema.parse(42)).toThrow(SchemaError);
    });

    it("should validate UrlSchema", () => {
      expect(UrlSchema.parse(undefined)).toBeUndefined();
      expect(UrlSchema.parse("https://example.com/path?q=1")).toBe("https://example.com/path?q=1");
      expect(() => UrlSchema.parse("")).toThrow("Must be a valid URL");
      expect(() => UrlSchema.parse("not-a-url")).toThrow("Must be a valid URL");
      expect(() => UrlSchema.parse(123)).toThrow("Must be a valid URL");
    });

    it("should validate arrays and integers with default messages", () => {
      expect(validateArray("not-array", NonEmptyStringSchema).success).toBe(false);
      expect(validateArray(["ok", ""], NonEmptyStringSchema).success).toBe(false);
      expect(validateArray(["a", "b"], NonEmptyStringSchema)).toEqual(ok(["a", "b"]));

      expect(validateInteger(5, { typeMessage: "t", intMessage: "i", min: 10 }).success).toBe(false);
      expect(validateInteger(50, { typeMessage: "t", intMessage: "i", max: 10 }).success).toBe(false);
      expect(new SchemaError([]).message).toBe("Validation failed");
    });
  });
});

describe("validation utility functions", () => {
  const testSchema = NonEmptyStringSchema;

  describe("validateWithSchema", () => {
    it("should return validated data for valid input", () => {
      expect(validateWithSchema(testSchema, "valid", "test string")).toBe("valid");
    });

    it("should throw ValidationError for SchemaError failures", () => {
      expect(() => validateWithSchema(testSchema, "", "test string"))
        .toThrow(ValidationError);

      expect(() => validateWithSchema(PaginationSchema, { p: 0 }, "pagination"))
        .toThrow("Invalid pagination: Page number must be greater than 0");
    });

    it("should support structural external validators exposing issues or errors", () => {
      const issuesSchema = {
        parse(): string {
          throw Object.assign(new Error("External"), {
            issues: [
              {
                path: ["name"],
                message: "External issue",
              },
            ],
          });
        },
      };
      expect(() => validateWithSchema(issuesSchema, {}, "payload"))
        .toThrow("Invalid payload: External issue");

      const errorsSchema = {
        parse(): string {
          throw Object.assign(new Error("External"), {
            errors: [
              { path: [], message: "External error" },
            ],
          });
        },
      };
      expect(() => validateWithSchema(errorsSchema, {}, "payload"))
        .toThrow("Invalid payload: External error");
    });

    it("should handle empty SchemaError issues and re-throw non-schema errors", () => {
      const emptySchemaError = {
        parse(): string {
          throw new SchemaError([]);
        },
      };
      expect(() => validateWithSchema(emptySchemaError, {}, "empty"))
        .toThrow("Invalid empty: Validation failed");

      const customSchema = createSchema<string>(() => {
        throw new Error("Custom error");
      });
      expect(() => validateWithSchema(customSchema, "test", "context"))
        .toThrow("Custom error");
    });
  });

  describe("safeValidate", () => {
    it("should return success or SchemaError failure", () => {
      const validResult = safeValidate(testSchema, "valid");
      expect(validResult).toEqual({ success: true, data: "valid" });

      const invalidResult = safeValidate(testSchema, "");
      expect(invalidResult.success).toBe(false);
      if (!invalidResult.success) {
        expect(invalidResult.error).toBeInstanceOf(SchemaError);
      }

      const customFail = createSchema<string>(() => fail("Bad value", ["field"]));
      const res = safeValidate(customFail, "x");
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0].path).toEqual(["field"]);
      }
    });
  });
});
