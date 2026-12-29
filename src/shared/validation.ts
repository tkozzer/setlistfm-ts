/**
 * @file validation.ts
 * @description Zero-dependency native validation primitives and shared schemas for the setlist.fm API.
 * @author tkozzer
 * @module validation
 */

import type { PaginationMetadata } from "./types";
import { ValidationError } from "./error";

/**
 * Single validation failure detail.
 */
export type SchemaIssue = {
  /** Property path where validation failed */
  path: Array<string | number>;
  /** Human-readable error message */
  message: string;
};

/**
 * Error thrown by {@link Schema.parse} when validation fails.
 */
export class SchemaError extends Error {
  /** List of validation issues */
  readonly issues: SchemaIssue[];
  /** Alias for {@link issues} */
  readonly errors: SchemaIssue[];

  constructor(issues: SchemaIssue[]) {
    super(issues[0]?.message ?? "Validation failed");
    this.name = "SchemaError";
    this.issues = issues;
    this.errors = issues;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Result returned by {@link Schema.safeParse} and {@link safeValidate}.
 */
export type SafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: SchemaError };

/**
 * Lightweight runtime validation schema interface.
 */
export type Schema<T> = {
  /** Parses and returns valid data, or throws {@link SchemaError}. */
  parse: (input: unknown) => T;
  /** Safely parses data without throwing. */
  safeParse: (input: unknown) => SafeParseResult<T>;
};

/**
 * Structural schema type accepted by {@link validateWithSchema} (compatible with built-in and custom schemas).
 */
export type ParseableSchema<T> = {
  parse: (input: unknown) => T;
};

/**
 * Field specification for {@link createObjectSchema}.
 */
export type ObjectFieldSpec<T> = {
  /** Validator schema for the property value */
  schema: Schema<T>;
  /** Whether the property may be omitted or undefined */
  optional?: boolean;
};

/**
 * Helper to create a {@link SafeParseResult} success value.
 *
 * @param {T} data - Parsed valid data.
 * @returns {SafeParseResult<T>} Success result.
 */
export function ok<T>(data: T): SafeParseResult<T> {
  return { success: true, data };
}

/**
 * Helper to create a {@link SafeParseResult} failure value.
 *
 * @param {string} message - Validation error message.
 * @param {Array<string | number>} [path] - Field path.
 * @returns {SafeParseResult<never>} Failure result.
 */
export function fail(message: string, path: Array<string | number> = []): SafeParseResult<never> {
  return {
    success: false,
    error: new SchemaError([{ path, message }]),
  };
}

/**
 * Helper to prepend a key or index to every issue path in a failed result.
 *
 * @param {SchemaError} error - Underlying schema error.
 * @param {string | number} segment - Path segment to prepend.
 * @returns {SafeParseResult<never>} Failure result with prefixed paths.
 */
export function failWithPath(error: SchemaError, segment: string | number): SafeParseResult<never> {
  return {
    success: false,
    error: new SchemaError(
      error.issues.map((issue) => ({
        path: [segment, ...issue.path],
        message: issue.message,
      })),
    ),
  };
}

/**
 * Creates a {@link Schema} from a non-throwing validation function.
 *
 * @param {(input: unknown) => SafeParseResult<T>} validate - Validation implementation.
 * @returns {Schema<T>} Schema instance exposing `parse` and `safeParse`.
 */
export function createSchema<T>(validate: (input: unknown) => SafeParseResult<T>): Schema<T> {
  return {
    safeParse: validate,
    parse(input: unknown): T {
      const result = validate(input);
      if (result.success) {
        return result.data;
      }
      throw result.error;
    },
  };
}

/**
 * Type guard verifying that a value is a plain non-null, non-array object.
 *
 * @param {unknown} value - Value to inspect.
 * @returns {boolean} True when value is a record object.
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Creates a strict integer schema with optional bounds.
 *
 * @param {object} options - Integer bounds and custom error messages.
 * @param {string} [options.typeMessage] - Message when input is not a number.
 * @param {string} [options.intMessage] - Message when input is not an integer.
 * @param {number} [options.min] - Optional inclusive minimum.
 * @param {string} [options.minMessage] - Message when below minimum.
 * @param {number} [options.max] - Optional inclusive maximum.
 * @param {string} [options.maxMessage] - Message when above maximum.
 * @returns {Schema<number>} Integer schema.
 */
export function createIntegerSchema(
  options: {
    typeMessage?: string;
    intMessage?: string;
    min?: number;
    minMessage?: string;
    max?: number;
    maxMessage?: string;
  } = {},
): Schema<number> {
  return createSchema((input) => {
    if (typeof input !== "number" || Number.isNaN(input)) {
      return fail(options.typeMessage ?? "Expected number");
    }
    if (!Number.isInteger(input)) {
      return fail(options.intMessage ?? "Expected integer");
    }
    if (options.min !== undefined && input < options.min) {
      return fail(options.minMessage ?? `Number must be at least ${options.min}`);
    }
    if (options.max !== undefined && input > options.max) {
      return fail(options.maxMessage ?? `Number must be at most ${options.max}`);
    }
    return ok(input);
  });
}

/**
 * Validates an integer within optional bounds.
 *
 * @param {unknown} input - Value to validate.
 * @param {object} options - Integer bounds and custom messages.
 * @returns {SafeParseResult<number>} Parsed integer or failure.
 */
export function validateInteger(
  input: unknown,
  options: Parameters<typeof createIntegerSchema>[0],
): SafeParseResult<number> {
  return createIntegerSchema(options).safeParse(input);
}

/**
 * Creates a schema validating an array of items against an element schema.
 *
 * @param {Schema<T>} itemSchema - Schema applied to each item.
 * @param {string} [typeMessage] - Error message when input is not an array.
 * @returns {Schema<T[]>} Array schema.
 */
export function createArraySchema<T>(
  itemSchema: Schema<T>,
  typeMessage = "Expected array",
): Schema<T[]> {
  return createSchema((input) => {
    if (!Array.isArray(input)) {
      return fail(typeMessage);
    }

    const results: T[] = [];
    for (let i = 0; i < input.length; i++) {
      const parsed = itemSchema.safeParse(input[i]);
      if (!parsed.success) {
        return failWithPath(parsed.error, i);
      }
      results.push(parsed.data);
    }

    return ok(results);
  });
}

/**
 * Validates an array by applying an element schema to each item.
 *
 * @param {unknown} input - Input value expected to be an array.
 * @param {Schema<T>} itemSchema - Schema applied to each item.
 * @param {string} [typeMessage] - Error message when input is not an array.
 * @returns {SafeParseResult<T[]>} Parsed array or failure.
 */
export function validateArray<T>(
  input: unknown,
  itemSchema: Schema<T>,
  typeMessage = "Expected array",
): SafeParseResult<T[]> {
  return createArraySchema(itemSchema, typeMessage).safeParse(input);
}

/**
 * Creates a schema validating a plain object from declarative field specs.
 *
 * @param {Record<string, ObjectFieldSpec<unknown>>} fields - Property validator definitions.
 * @param {object} [options] - Optional object message, strict mode, or cross-field refinement.
 * @param {string} [options.objectMessage] - Error message when input is not a plain object.
 * @param {boolean} [options.strict] - Reject unrecognized keys when true.
 * @param {(data: T) => string | null} [options.refine] - Optional cross-field validation returning an error message or null.
 * @returns {Schema<T>} Composed object schema.
 */
export function createObjectSchema<T extends Record<string, unknown>>(
  fields: { [K in keyof T]-?: ObjectFieldSpec<Exclude<T[K], undefined>> },
  options: {
    objectMessage?: string;
    strict?: boolean;
    refine?: (data: T) => string | null;
  } = {},
): Schema<T> {
  const entries = Object.entries(fields) as Array<[string, ObjectFieldSpec<unknown>]>;
  const allowedKeys = new Set(entries.map(([key]) => key));

  return createSchema((input) => {
    if (!isPlainObject(input)) {
      return fail(options.objectMessage ?? "Expected object");
    }

    if (options.strict) {
      const extraKeys = Object.keys(input).filter((key) => !allowedKeys.has(key));
      if (extraKeys.length > 0) {
        return fail(`Unrecognized key(s) in object: ${extraKeys.join(", ")}`);
      }
    }

    const result: Record<string, unknown> = {};

    for (const [key, spec] of entries) {
      const value = input[key];
      if (value === undefined) {
        if (spec.optional) {
          continue;
        }
        return fail("Required", [key]);
      }

      const parsed = spec.schema.safeParse(value);
      if (!parsed.success) {
        return failWithPath(parsed.error, key);
      }
      result[key] = parsed.data;
    }

    const typed = result as T;
    if (options.refine) {
      const refineError = options.refine(typed);
      if (refineError) {
        return fail(refineError);
      }
    }

    return ok(typed);
  });
}

const NonNegativeIntSchema = createIntegerSchema({ min: 0 });
const PositiveIntSchema = createIntegerSchema({ min: 1 });

/**
 * Creates a schema validating a standard paginated setlist.fm API collection response.
 *
 * @param {K} itemsKey - Property name holding the collection array (e.g., `"artist"`, `"setlist"`).
 * @param {Schema<T>} itemSchema - Validator schema for each element in the collection.
 * @param {string} [label] - Human-readable object label for error messages.
 * @returns {Schema<PaginationMetadata & Record<K, T[]>>} Composed paginated collection schema.
 */
export function createPaginatedSchema<K extends string, T>(
  itemsKey: K,
  itemSchema: Schema<T>,
  label = "Paginated response",
): Schema<PaginationMetadata & Record<K, T[]>> {
  const itemsArraySchema = createArraySchema(itemSchema, `${itemsKey} must be an array`);
  return createSchema((input) => {
    if (!isPlainObject(input)) {
      return fail(`${label} must be an object`);
    }

    const items = itemsArraySchema.safeParse(input[itemsKey]);
    if (!items.success) {
      return failWithPath(items.error, itemsKey);
    }

    const total = NonNegativeIntSchema.safeParse(input.total);
    if (!total.success) {
      return failWithPath(total.error, "total");
    }

    const page = PositiveIntSchema.safeParse(input.page);
    if (!page.success) {
      return failWithPath(page.error, "page");
    }

    const itemsPerPage = PositiveIntSchema.safeParse(input.itemsPerPage);
    if (!itemsPerPage.success) {
      return failWithPath(itemsPerPage.error, "itemsPerPage");
    }

    return ok({
      [itemsKey]: items.data,
      total: total.data,
      page: page.data,
      itemsPerPage: itemsPerPage.data,
    } as PaginationMetadata & Record<K, T[]>);
  });
}

/**
 * Validates a URL string using the platform `URL` constructor.
 *
 * @param {unknown} input - Value to validate.
 * @param {string} [message] - Custom error message.
 * @returns {SafeParseResult<string>} Valid URL string or failure.
 */
export function validateUrlString(
  input: unknown,
  message = "Must be a valid URL",
): SafeParseResult<string> {
  if (typeof input !== "string" || input.length === 0 || !URL.canParse(input)) {
    return fail(message);
  }
  return ok(input);
}

/**
 * Validates an exact calendar date without JavaScript Date rollover.
 *
 * @param {number} year - 4-digit year.
 * @param {number} month - Month (1-12).
 * @param {number} day - Day of month (1-31).
 * @returns {boolean} True if the calendar date exists.
 */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Validates an exact UTC date and time without local timezone or DST drift.
 *
 * @param {number} year - 4-digit year.
 * @param {number} month - Month (1-12).
 * @param {number} day - Day of month (1-31).
 * @param {number} hour - Hour (0-23).
 * @param {number} minute - Minute (0-59).
 * @param {number} second - Second (0-59).
 * @returns {boolean} True if the UTC timestamp is valid.
 */
export function isValidUtcDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): boolean {
  if (!isValidCalendarDate(year, month, day)) {
    return false;
  }
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 59;
}

const MBID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;
const LANGUAGE_REGEX = /^[a-z]{2}$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Schema for any string value (including empty strings).
 */
export const StringSchema: Schema<string> = createSchema((input) =>
  typeof input === "string" ? ok(input) : fail("Expected string"),
);

/**
 * Schema for boolean values.
 */
export const BooleanSchema: Schema<boolean> = createSchema((input) =>
  typeof input === "boolean" ? ok(input) : fail("Expected boolean"),
);

/**
 * Schema for required URL strings.
 */
export const RequiredUrlSchema: Schema<string> = createSchema((input) =>
  validateUrlString(input, "Must be a valid URL"),
);

/**
 * Schema for 1-based page number (`p`).
 */
export const PageNumberSchema: Schema<number> = createIntegerSchema({
  typeMessage: "Page number must be a number",
  intMessage: "Page number must be an integer",
  min: 1,
  minMessage: "Page number must be greater than 0",
});

/**
 * Schema for MusicBrainz MBID validation.
 */
export const MbidSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("MBID must be a string");
  }
  if (input.length === 0) {
    return fail("MBID is required");
  }
  if (!MBID_REGEX.test(input)) {
    return fail("MBID must be a valid UUID format");
  }
  return ok(input);
});

/**
 * Schema for ISO 3166-1 alpha-2 country codes (e.g., `"US"`, `"GB"`, `"DE"`).
 */
export const CountryCodeSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Country code must be a string");
  }
  if (input.length !== 2) {
    return fail("Country code must be exactly 2 characters");
  }
  if (!COUNTRY_CODE_REGEX.test(input)) {
    return fail("Country code must be 2 uppercase letters (ISO 3166-1 alpha-2)");
  }
  return ok(input);
});

/**
 * Schema for pagination parameters.
 */
export const PaginationSchema: Schema<{ p?: number }> = createObjectSchema(
  {
    p: { schema: PageNumberSchema, optional: true },
  },
  { objectMessage: "Pagination parameters must be an object" },
);

/**
 * Schema for extended pagination with items per page.
 */
export const ExtendedPaginationSchema: Schema<{ p?: number; itemsPerPage?: number }> =
  createObjectSchema(
    {
      p: { schema: PageNumberSchema, optional: true },
      itemsPerPage: {
        schema: createIntegerSchema({
          typeMessage: "Items per page must be a number",
          intMessage: "Items per page must be an integer",
          min: 1,
          minMessage: "Items per page must be greater than 0",
          max: 100,
          maxMessage: "Items per page cannot exceed 100",
        }),
        optional: true,
      },
    },
    { objectMessage: "Pagination parameters must be an object" },
  );

/**
 * Schema for language codes (ISO 639-1 lowercase two-letter codes).
 */
export const LanguageSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Language code must be a string");
  }
  if (input.length !== 2) {
    return fail("Language code must be exactly 2 characters");
  }
  if (!LANGUAGE_REGEX.test(input)) {
    return fail("Language code must contain only lowercase letters");
  }
  return ok(input);
});

/**
 * Schema for sort order options.
 */
export const SortOrderSchema: Schema<"asc" | "desc"> = createSchema((input) =>
  input === "asc" || input === "desc"
    ? ok(input)
    : fail("Sort order must be either 'asc' or 'desc'"),
);

/**
 * Schema for strict calendar date strings in `YYYY-MM-DD` format.
 */
export const DateSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Date must be in YYYY-MM-DD format");
  }
  const match = ISO_DATE_REGEX.exec(input);
  if (!match) {
    return fail("Date must be in YYYY-MM-DD format");
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (!isValidCalendarDate(year, month, day)) {
    return fail("Date must be a valid date");
  }
  return ok(input);
});

/**
 * Schema for date range parameters (`YYYY-MM-DD`).
 */
export const DateRangeSchema: Schema<{ from?: string; to?: string }> = createObjectSchema(
  {
    from: { schema: DateSchema, optional: true },
    to: { schema: DateSchema, optional: true },
  },
  {
    objectMessage: "Date range must be an object",
    refine: (data) =>
      data.from && data.to && data.from > data.to
        ? "Start date must be before or equal to end date"
        : null,
  },
);

/**
 * Schema for non-empty string validation with whitespace trimming.
 */
export const NonEmptyStringSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("Expected string");
  }
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return fail("Value cannot be empty");
  }
  return ok(trimmed);
});

/**
 * Schema for optional string values with whitespace trimming.
 */
export const OptionalStringSchema: Schema<string | undefined> = createSchema((input) => {
  if (input === undefined) {
    return ok(undefined);
  }
  if (typeof input !== "string") {
    return fail("Expected string");
  }
  return ok(input.trim());
});

/**
 * Schema for optional URL validation.
 */
export const UrlSchema: Schema<string | undefined> = createSchema((input) => {
  if (input === undefined) {
    return ok(undefined);
  }
  return validateUrlString(input, "Must be a valid URL");
});

/**
 * Validates and parses data using a schema, throwing {@link ValidationError} on schema errors.
 *
 * @param {ParseableSchema<T>} schema - The schema to validate against.
 * @param {unknown} data - The data to validate.
 * @param {string} context - Context for error messages (e.g., `"MBID parameter"`).
 * @returns {T} The validated and parsed data.
 * @throws {ValidationError} If validation fails.
 */
export function validateWithSchema<T>(
  schema: ParseableSchema<T>,
  data: unknown,
  context: string,
): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof SchemaError) {
      const firstError = error.issues[0];
      const message = `Invalid ${context}: ${firstError?.message ?? error.message}`;
      throw new ValidationError(message, firstError?.path?.[0]?.toString());
    }

    if (isPlainObject(error)) {
      const issues = Array.isArray(error.issues)
        ? error.issues
        : Array.isArray(error.errors)
          ? error.errors
          : null;
      if (
        issues &&
        issues.length > 0 &&
        isPlainObject(issues[0]) &&
        typeof issues[0].message === "string"
      ) {
        const firstPath = Array.isArray(issues[0].path) ? issues[0].path[0]?.toString() : undefined;
        throw new ValidationError(`Invalid ${context}: ${issues[0].message}`, firstPath);
      }
    }

    throw error;
  }
}

/**
 * Safely validates data and returns either the parsed result or a {@link SchemaError}.
 *
 * @param {Schema<T>} schema - The schema to validate against.
 * @param {unknown} data - The data to validate.
 * @returns {SafeParseResult<T>} Validation result.
 */
export function safeValidate<T>(schema: Schema<T>, data: unknown): SafeParseResult<T> {
  return schema.safeParse(data);
}
