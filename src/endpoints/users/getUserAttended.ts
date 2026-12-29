/**
 * @file getUserAttended.ts
 * @description Retrieves setlists of concerts attended by a user (`GET /1.0/user/{userId}/attended`).
 * @author tkozzer
 * @module users
 */

import type { Setlists } from "@endpoints/setlists/types";
import type { UserId } from "@shared/types";
import type { HttpClient } from "@utils/http";

import type { GetUserAttendedParams } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { GetUserAttendedParamsSchema, UserIdParamSchema } from "./validation";

/**
 * Retrieves a paginated list of setlists of concerts attended by a user (`GET /1.0/user/{userId}/attended`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {UserId} userId - The user's unique userId on setlist.fm.
 * @param {GetUserAttendedParams} [params] - Optional pagination parameters (`{ p?: number }`).
 * @returns {Promise<Setlists>} A promise that resolves to the paginated setlists response.
 * @throws {ValidationError} If `userId` or pagination parameters are invalid.
 * @throws {NotFoundError} If the user does not exist or has no attended setlists.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getUserAttended(
  httpClient: HttpClient,
  userId: UserId,
  params: GetUserAttendedParams = {},
): Promise<Setlists> {
  const validatedUserId = validateWithSchema(UserIdParamSchema, userId, "user ID");
  const validatedParams = validateWithSchema(
    GetUserAttendedParamsSchema,
    params,
    "pagination parameters",
  );
  const endpoint = `/user/${encodeURIComponent(validatedUserId)}/attended`;

  try {
    return await httpClient.get<Setlists>(endpoint, validatedParams);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve user attended setlists");
  }
}
