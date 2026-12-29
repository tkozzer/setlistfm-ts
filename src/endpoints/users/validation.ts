/**
 * @file validation.ts
 * @description Validation schemas specific to user endpoints.
 * @author tkozzer
 * @module users
 */

import type { User } from "@shared/types";
import type { Schema } from "@shared/validation";
import type { GetUserAttendedParams, GetUserEditedParams } from "./types";

import {
  createObjectSchema,
  createSchema,
  fail,
  NonEmptyStringSchema,
  ok,
  PaginationSchema,
  RequiredUrlSchema,
} from "@shared/validation";

const TrimmedStringSchema: Schema<string> = createSchema(input =>
  typeof input === "string"
    ? ok(input.trim())
    : fail("Expected string"),
);

/**
 * Schema for validating a user ID path parameter.
 */
export const UserIdParamSchema: Schema<string> = createSchema((input) => {
  if (typeof input !== "string") {
    return fail("User ID must be a string");
  }
  const trimmed = input.trim();
  return trimmed.length > 0
    ? ok(trimmed)
    : fail("User ID is required");
});

/**
 * Schema for `GET /1.0/user/{userId}/attended` pagination parameters.
 */
export const GetUserAttendedParamsSchema: Schema<GetUserAttendedParams> = PaginationSchema;

/**
 * Schema for `GET /1.0/user/{userId}/edited` pagination parameters.
 */
export const GetUserEditedParamsSchema: Schema<GetUserEditedParams> = PaginationSchema;

/**
 * Schema for validating a user object returned by `GET /1.0/user/{userId}`.
 */
export const UserSchema: Schema<User> = createObjectSchema<User>(
  {
    userId: { schema: NonEmptyStringSchema },
    fullname: { schema: TrimmedStringSchema, optional: true },
    lastFm: { schema: TrimmedStringSchema, optional: true },
    mySpace: { schema: TrimmedStringSchema, optional: true },
    twitter: { schema: TrimmedStringSchema, optional: true },
    flickr: { schema: TrimmedStringSchema, optional: true },
    website: { schema: TrimmedStringSchema, optional: true },
    about: { schema: TrimmedStringSchema, optional: true },
    url: { schema: RequiredUrlSchema, optional: true },
  },
  { objectMessage: "User must be an object" },
);
