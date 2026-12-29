/**
 * @file types.ts
 * @description Type definitions specific to user endpoints.
 * @author tkozzer
 * @module users
 */

import type { PaginationParams, User, UserId } from "@shared/types";

export type { User, UserId };

/**
 * Parameters for retrieving a user profile via `GET /1.0/user/{userId}`.
 */
export type GetUserParams = {
  /** The user's unique userId */
  userId: UserId;
};

/**
 * Query parameters for retrieving setlists attended by a user via `GET /1.0/user/{userId}/attended`.
 */
export type GetUserAttendedParams = PaginationParams;

/**
 * Query parameters for retrieving setlists edited by a user via `GET /1.0/user/{userId}/edited`.
 */
export type GetUserEditedParams = PaginationParams;
