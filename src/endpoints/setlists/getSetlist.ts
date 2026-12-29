/**
 * @file getSetlist.ts
 * @description Retrieves a setlist by its unique setlist ID.
 * @author tkozzer
 * @module setlists
 */

import type { HttpClient } from "@utils/http";

import type { Setlist } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";
import { GetSetlistParamsSchema, SetlistSchema } from "./validation";

/**
 * Retrieves the current version of a setlist for the provided setlist ID (`GET /1.0/setlist/{setlistId}`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {string} setlistId - The setlist ID (7-8 character hexadecimal string).
 * @returns {Promise<Setlist>} A promise that resolves to the validated setlist object.
 * @throws {ValidationError} If the setlist ID or response is invalid.
 * @throws {NotFoundError} If the setlist with the given ID is not found.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function getSetlist(httpClient: HttpClient, setlistId: string): Promise<Setlist> {
  const { setlistId: validatedSetlistId } = validateWithSchema(
    GetSetlistParamsSchema,
    { setlistId },
    "setlist ID parameter",
  );
  const endpoint = `/setlist/${encodeURIComponent(validatedSetlistId)}`;

  try {
    const response = await httpClient.get<Setlist>(endpoint);
    return validateWithSchema(SetlistSchema, response, "setlist response");
  }
  catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to retrieve setlist");
  }
}
