/**
 * @file getUser.ts
 * @description Retrieves a user profile by userId (`GET /1.0/user/{userId}`).
 * @author tkozzer
 * @module users
 */

import type { User, UserId } from "@shared/types";
import type { HttpClient } from "@utils/http";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { UserIdParamSchema } from "./validation";

/**
 * Retrieves a user by their `userId` (`GET /1.0/user/{userId}`).
 *
 * @deprecated Marked deprecated by the official setlist.fm API v1.0 documentation:
 * the upstream endpoint always returns a 200 OK result even if the user does not exist.
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {UserId} userId - The user's unique userId on setlist.fm.
 * @returns {Promise<User>} A promise that resolves to the user profile object.
 * @throws {ValidationError} If `userId` is empty or invalid.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getUser(httpClient: HttpClient, userId: UserId): Promise<User> {
  const validatedUserId = validateWithSchema(UserIdParamSchema, userId, "user ID");
  const endpoint = `/user/${encodeURIComponent(validatedUserId)}`;

  try {
    return await httpClient.get<User>(endpoint);
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve user");
  }
}
