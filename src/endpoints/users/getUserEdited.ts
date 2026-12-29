/**
 * @file getUserEdited.ts
 * @description Retrieves setlists edited by a user (`GET /1.0/user/{userId}/edited`).
 * @author tkozzer
 * @module users
 */

import type { Setlists } from "@endpoints/setlists/types";
import type { UserId } from "@shared/types";
import type { HttpClient } from "@utils/http";

import type { GetUserEditedParams } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { GetUserEditedParamsSchema, UserIdParamSchema } from "./validation";

/**
 * Retrieves a paginated list of setlists edited by a user (`GET /1.0/user/{userId}/edited`).
 * Returned setlists represent the current version, not the historical revision edited by the user.
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {UserId} userId - The user's unique userId on setlist.fm.
 * @param {GetUserEditedParams} [params] - Optional pagination parameters (`{ p?: number }`).
 * @returns {Promise<Setlists>} A promise that resolves to the paginated setlists response.
 * @throws {ValidationError} If `userId` or pagination parameters are invalid.
 * @throws {NotFoundError} If the user does not exist or has no edited setlists.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getUserEdited(
  httpClient: HttpClient,
  userId: UserId,
  params: GetUserEditedParams = {},
): Promise<Setlists> {
  const validatedUserId = validateWithSchema(UserIdParamSchema, userId, "user ID");
  const validatedParams = validateWithSchema(
    GetUserEditedParamsSchema,
    params,
    "pagination parameters",
  );
  const endpoint = `/user/${encodeURIComponent(validatedUserId)}/edited`;

  try {
    return await httpClient.get<Setlists>(endpoint, validatedParams);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve user edited setlists");
  }
}
