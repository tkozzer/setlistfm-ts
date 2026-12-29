/**
 * @file index.ts
 * @description Exports for the shared module.
 * @author tkozzer
 * @module shared
 */

// Error handling (public error classes and response mapper)
export {
  AuthenticationError,
  createErrorFromResponse,
  NotFoundError,
  RateLimitError,
  ServerError,
  SetlistFMAPIError,
  SetlistFMError,
  TimeoutError,
  ValidationError,
} from "./error";

// Metadata utilities
export {
  createResponseMetadata,
  getLibraryInfo,
} from "./metadata";
export type {
  LibraryInfo,
  ResponseMetadata,
} from "./metadata";

// Pagination utilities
export {
  delay,
  extractPaginationInfo,
  getNextPageParams,
  getPrevPageParams,
  validatePaginationParams,
} from "./pagination";
export type {
  ExtendedPaginationParams,
  PaginationInfo,
} from "./pagination";

// Core type definitions
export * from "./types";

// Public validation schemas and helpers
export {
  CountryCodeSchema,
  DateRangeSchema,
  DateSchema,
  ExtendedPaginationSchema,
  LanguageSchema,
  MbidSchema,
  NonEmptyStringSchema,
  OptionalStringSchema,
  PaginationSchema,
  safeValidate,
  SchemaError,
  SortOrderSchema,
  UrlSchema,
  validateWithSchema,
} from "./validation";
export type {
  ParseableSchema,
  SafeParseResult,
  Schema,
  SchemaIssue,
} from "./validation";
