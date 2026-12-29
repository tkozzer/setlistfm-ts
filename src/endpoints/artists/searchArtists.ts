/**
 * @file searchArtists.ts
 * @description Searches for artists using various criteria.
 * @author tkozzer
 * @module artists
 */

import type { HttpClient } from "@utils/http";

import type { Artists, SearchArtistsParams } from "./types";

import { handleEndpointError } from "@shared/error";
import { validateWithSchema } from "@shared/validation";

import { SearchArtistsParamsSchema } from "./validation";

/**
 * Searches for artists using various criteria (`GET /1.0/search/artists`).
 *
 * @param {HttpClient} httpClient - The HTTP client instance.
 * @param {SearchArtistsParams} params - Search parameters (at least one of `artistName`, `artistMbid`, or `artistTmid` required).
 * @returns {Promise<Artists>} A promise that resolves to the paginated artists search results.
 * @throws {ValidationError} If the search parameters are invalid or missing.
 * @throws {NotFoundError} If no artists are found matching the criteria.
 * @throws {AuthenticationError} If the API key is invalid.
 * @throws {SetlistFMAPIError} For other API errors.
 */
export async function searchArtists(
  httpClient: HttpClient,
  params: SearchArtistsParams,
): Promise<Artists> {
  const validatedParams = validateWithSchema(
    SearchArtistsParamsSchema,
    params,
    "search parameters",
  );
  const endpoint = "/search/artists";

  try {
    return await httpClient.get<Artists>(endpoint, validatedParams);
  } catch (error: unknown) {
    handleEndpointError(error, endpoint, "Failed to search artists");
  }
}
